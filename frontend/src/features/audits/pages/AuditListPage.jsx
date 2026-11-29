import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAudits } from "../hooks/useAudits.js";
import { AuditCard } from "../components/AuditCard.jsx";
import { AuditEmptyState } from "../components/AuditEmptyState.jsx";
import { AuditSummaryBar } from "../components/AuditSummaryBar.jsx";
import { usePageFilter } from "@/hooks/usePageFilter.js";
import { useStores } from "@/features/survey/hooks/useStores.js";

const STATUS_FILTERS = [
	{ value: "", label: "Active Dispatches" },
	{ value: "NOT_STARTED", label: "Not started" },
	{ value: "IN_PROGRESS", label: "In progress" },
	{ value: "COMPLETED", label: "Completed" },
	{ value: "NEEDS_REVIEW", label: "Needs review" },
	{ value: "ARCHIVED", label: "Archived" },
];

export const AuditListPage = () => {
	const navigate = useNavigate();
	const [statusFilter, setStatusFilter] = usePageFilter("audits", "status", "");
	const [page, setPage] = usePageFilter("audits", "page", 1);
	const [storeId, setStoreId] = usePageFilter("audits", "storeId", "");
	const [visitDate, setVisitDate] = usePageFilter("audits", "visitDate", "");
	const [searchInput, setSearchInput] = useState(() => {
		try {
			return sessionStorage.getItem("aires-audits-search") || "";
		} catch {
			return "";
		}
	});
	const [search, setSearch] = usePageFilter("audits", "search", "");

	const { stores = [] } = useStores();
	const storeOptions = useMemo(
		() =>
			[...stores].sort((a, b) =>
				String(a.name || "").localeCompare(String(b.name || "")),
			),
		[stores],
	);

	// Queries active dispatches by default; passes status=ARCHIVED when viewing archived visits
	const queryParams = useMemo(() => {
		const params = {
			page,
			limit: 20,
			storeId: storeId || undefined,
			search: search || undefined,
			from: visitDate || undefined,
			to: visitDate || undefined,
		};
		if (statusFilter === "ARCHIVED") {
			return { ...params, status: "ARCHIVED", includeArchived: "true" };
		}
		return {
			...params,
			status: statusFilter || undefined,
			includeArchived: undefined,
		};
	}, [statusFilter, page, storeId, visitDate, search]);

	const { data, isLoading, isError, error } = useAudits(queryParams);

	const audits = data?.audits || [];
	const meta = data?.meta || { page: 1, totalPages: 1, total: 0 };

	// Client-side safety filter: strictly excludes any archived assignments or inactive stores when on active view
	const visibleAudits = useMemo(() => {
		if (statusFilter === "ARCHIVED") {
			return audits.filter(
				(a) => a.assignment?.status === "ARCHIVED" || a.store?.active === false,
			);
		}
		return audits.filter(
			(a) => a.assignment?.status !== "ARCHIVED" && a.store?.active !== false,
		);
	}, [audits, statusFilter]);

	const applySearch = (event) => {
		event.preventDefault();
		const next = searchInput.trim();
		try {
			sessionStorage.setItem("aires-audits-search", next);
		} catch {
			/* ignore */
		}
		setSearch(next);
		setPage(1);
	};

	const clearExtraFilters = () => {
		setStoreId("");
		setVisitDate("");
		setSearch("");
		setSearchInput("");
		try {
			sessionStorage.removeItem("aires-audits-search");
		} catch {
			/* ignore */
		}
		setPage(1);
	};

	const hasExtraFilters = Boolean(storeId || visitDate || search);

	return (
		<div className="space-y-4">
			{/* Header */}
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h1 className="text-lg font-black text-slate-800">Audit visits</h1>
					<p className="mt-0.5 text-xs text-slate-500">
						Field audit visits and price collection records across active survey
						cycles.
					</p>
				</div>
			</div>

			{/* Summary */}
			<AuditSummaryBar audits={visibleAudits} />

			{/* Status Filters */}
			<div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
				{STATUS_FILTERS.map((filter) => (
					<button
						key={filter.value || "all"}
						type="button"
						onClick={() => {
							setStatusFilter(filter.value);
							setPage(1);
						}}
						className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
							statusFilter === filter.value
								? "bg-[#A41821] text-white"
								: "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
						}`}
					>
						{filter.label}
					</button>
				))}
			</div>

			{/* Store / date / search */}
			<form
				onSubmit={applySearch}
				className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:flex-wrap sm:items-end"
			>
				<label className="flex min-w-[10rem] flex-1 flex-col gap-1">
					<span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
						Store
					</span>
					<select
						value={storeId}
						onChange={(event) => {
							setStoreId(event.target.value);
							setPage(1);
						}}
						className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#A41821]"
					>
						<option value="">All stores</option>
						{storeOptions.map((store) => (
							<option key={store.id} value={store.id}>
								{store.name}
								{store.area ? ` · ${store.area}` : ""}
							</option>
						))}
					</select>
				</label>

				<label className="flex min-w-[9rem] flex-col gap-1">
					<span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
						Visit date
					</span>
					<input
						type="date"
						value={visitDate}
						onChange={(event) => {
							setVisitDate(event.target.value);
							setPage(1);
						}}
						className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#A41821]"
					/>
				</label>

				<label className="flex min-w-[12rem] flex-[2] flex-col gap-1">
					<span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
						Search
					</span>
					<input
						type="search"
						value={searchInput}
						onChange={(event) => setSearchInput(event.target.value)}
						placeholder="e.g. Straight Market"
						className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#A41821]"
					/>
				</label>

				<div className="flex items-center gap-2">
					<button
						type="submit"
						className="rounded-xl bg-[#A41821] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#7F1219] cursor-pointer"
					>
						Search
					</button>
					{hasExtraFilters ? (
						<button
							type="button"
							onClick={clearExtraFilters}
							className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 cursor-pointer"
						>
							Clear
						</button>
					) : null}
				</div>
			</form>

			{/* Loading */}
			{isLoading && (
				<div className="flex items-center justify-center py-12">
					<div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A41821] border-t-transparent" />
				</div>
			)}

			{/* Error */}
			{isError && (
				<div className="rounded-2xl border border-red-200 bg-red-50 p-4">
					<p className="text-xs font-medium text-[#A41821]">
						{error?.message || "Unable to load audits"}
					</p>
				</div>
			)}

			{/* List */}
			{!isLoading && !isError && (
				<>
					{visibleAudits.length === 0 ? (
						<AuditEmptyState
							title={
								statusFilter === "ARCHIVED"
									? "No archived audits found"
									: "No matching audits found"
							}
							description={
								hasExtraFilters || statusFilter
									? "No audits match the selected store, date, status, or search."
									: "Start a field audit from the active assignments page."
							}
							action={
								hasExtraFilters ? (
									<button
										type="button"
										onClick={clearExtraFilters}
										className="rounded-xl bg-[#A41821] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#7F1219] cursor-pointer"
									>
										Clear filters
									</button>
								) : (
									<button
										type="button"
										onClick={() => navigate("/progress")}
										className="rounded-xl bg-[#A41821] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#7F1219] cursor-pointer"
									>
										Go to assignments
									</button>
								)
							}
						/>
					) : (
						<div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
							{visibleAudits.map((audit) => (
								<AuditCard key={audit.id} audit={audit} />
							))}
						</div>
					)}

					{/* Pagination */}
					{meta.totalPages > 1 && (
						<div className="flex items-center justify-between pt-2">
							<button
								type="button"
								disabled={page === 1}
								onClick={() => setPage((p) => Math.max(1, p - 1))}
								className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
							>
								Previous
							</button>
							<span className="text-xs font-semibold text-slate-500">
								Page {meta.page} of {meta.totalPages}
							</span>
							<button
								type="button"
								disabled={page >= meta.totalPages}
								onClick={() => setPage((p) => p + 1)}
								className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
							>
								Next
							</button>
						</div>
					)}
				</>
			)}
		</div>
	);
};
