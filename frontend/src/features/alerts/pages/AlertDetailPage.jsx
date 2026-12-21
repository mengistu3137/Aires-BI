import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAlert } from "../hooks/useAlert.js";
import { useResolveAlert } from "../hooks/useAlertMutations.js";
import { useAuth } from "@/hooks/useAuth.js";
import { hasPermission, PERMISSIONS } from "@/permissions/permissions.js";
import { AlertSeverityBadge } from "../components/AlertSeverityBadge.jsx";
import { AlertTypeBadge } from "../components/AlertTypeBadge.jsx";
import { AlertStatusBadge } from "../components/AlertStatusBadge.jsx";
import { AlertProductContext } from "../components/AlertProductContext.jsx";
import { AlertResolutionSection } from "../components/AlertResolutionSection.jsx";
import { AlertResolveModal } from "../components/AlertResolveModal.jsx";
import { AlertCauseSection } from "../components/AlertCauseSection.jsx";
import { AlertBenchmarkChangeModal } from "../components/AlertBenchmarkChangeModal.jsx";
import { useProductSurveyPeriodAnalysis } from "@/features/price-analysis/hooks/useProductSurveyPeriodAnalysis.js";
import { formatDateTime, formatPrice } from "../utils/alert.utils.js";

export const AlertDetailPage = () => {
	const { id } = useParams();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { isManager, role, user } = useAuth();
	const [showResolveModal, setShowResolveModal] = useState(false);
	const [showBenchmarkModal, setShowBenchmarkModal] = useState(false);
	const [resolveError, setResolveError] = useState(null);
	const [benchmarkChange, setBenchmarkChange] = useState(null);

	const { data: alert, isLoading, isError, error } = useAlert(id);
	const { data: analysis, isLoading: analysisLoading } =
		useProductSurveyPeriodAnalysis({
			productId: alert?.productId,
			surveyPeriodId: alert?.surveyPeriodId,
		});
	const competitorPrices = analysis?.competitorPrices || [];
	const resolveMutation = useResolveAlert();

	const canEditBenchmark = hasPermission(role, PERMISSIONS.EDIT_BENCHMARKS);
	const canChangeBenchmark =
		canEditBenchmark && alert && !alert.resolved && alert.productId;

	const handleResolve = async ({ resolutionNote }) => {
		setResolveError(null);
		try {
			await resolveMutation.mutateAsync({
				id,
				payload: { resolutionNote },
			});
			setShowResolveModal(false);
		} catch (err) {
			setResolveError(
				err?.response?.data?.message ||
					err?.message ||
					"Unable to resolve this alert",
			);
		}
	};

	const handleBenchmarkSuccess = (change) => {
		setBenchmarkChange(change);
		queryClient.invalidateQueries({ queryKey: ["alerts"] });
		queryClient.invalidateQueries({ queryKey: ["alerts", "detail", id] });
	};

	if (isLoading) {
		return (
			<div className="flex items-center justify-center py-20">
				<div className="h-10 w-10 animate-spin rounded-full border-4 border-[#A41821] border-t-transparent" />
			</div>
		);
	}

	if (isError || !alert) {
		return (
			<div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
				<p className="text-sm font-bold text-[#A41821]">
					{error?.message || "Alert not found"}
				</p>
				<button
					type="button"
					onClick={() => navigate("/alerts")}
					className="mt-3 rounded-xl bg-[#A41821] px-4 py-2 text-xs font-bold text-white"
				>
					Back to alerts
				</button>
			</div>
		);
	}

	const canResolve = isManager && !alert.resolved;

	return (
		<div className="space-y-4">
			<button
				type="button"
				onClick={() => navigate("/alerts")}
				className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 cursor-pointer"
			>
				<svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth={2}
						d="M15 19l-7-7 7-7"
					/>
				</svg>
				Back to alerts
			</button>

			{/* Header */}
			<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
				<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
					<div className="min-w-0 flex-1">
						<h1 className="text-base font-black text-slate-800">
							{alert.product?.name || "Unknown product"}
						</h1>
						<p className="mt-0.5 text-xs text-slate-500">
							{alert.product?.category}
							{alert.product?.sku && ` · SKU ${alert.product.sku}`}
						</p>
					</div>
					<AlertSeverityBadge severity={alert.severity} size="md" />
				</div>

				<div className="mt-3 flex flex-wrap items-center gap-2">
					<AlertTypeBadge type={alert.type} />
					<AlertStatusBadge resolved={alert.resolved} size="md" />
					<span className="ml-auto text-[11px] text-slate-400">
						{formatDateTime(alert.createdAt)}
					</span>
				</div>
			</div>

			{/* Cause + named competitors + graph */}
			<AlertCauseSection
				alert={alert}
				competitorPrices={competitorPrices}
				competitorsLoading={analysisLoading}
			/>

			{/* Recent benchmark change confirmation */}
			{benchmarkChange && (
				<div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-xs">
					<p className="text-[11px] font-bold uppercase tracking-wider text-[#017C4D]">
						Benchmark price updated
					</p>
					<dl className="mt-2 space-y-1.5 text-xs text-slate-700">
						<div className="flex justify-between gap-3">
							<dt className="font-semibold text-slate-500">New Queens price</dt>
							<dd className="font-mono font-black text-slate-900">
								{formatPrice(benchmarkChange.price)}
							</dd>
						</div>
						{benchmarkChange.previousPrice != null && (
							<div className="flex justify-between gap-3">
								<dt className="font-semibold text-slate-500">Previous price</dt>
								<dd className="font-mono font-bold text-slate-600">
									{formatPrice(benchmarkChange.previousPrice)}
								</dd>
							</div>
						)}
						<div className="flex justify-between gap-3">
							<dt className="font-semibold text-slate-500">Changed by</dt>
							<dd className="font-bold text-slate-800">
								{benchmarkChange.changedBy || user?.name || "—"}
							</dd>
						</div>
						<div className="flex justify-between gap-3">
							<dt className="font-semibold text-slate-500">Date &amp; time</dt>
							<dd className="font-semibold text-slate-800">
								{formatDateTime(benchmarkChange.changedAt)}
							</dd>
						</div>
					</dl>
				</div>
			)}

			{/* Change benchmark CTA */}
			{canChangeBenchmark && (
				<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
					<p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
						Next step
					</p>
					<p className="mt-1 text-xs text-slate-600">
						Review the comparison above first. When you are ready, open the form to
						update Queens’ official benchmark price.
					</p>
					<button
						type="button"
						onClick={() => setShowBenchmarkModal(true)}
						className="mt-3 w-full rounded-xl bg-[#A41821] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#7F1219] cursor-pointer sm:w-auto sm:px-5"
					>
						Change the Benchmark price of Queens
					</button>
				</div>
			)}

			{alert.resolved && !benchmarkChange && (
				<div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
					<p className="text-xs text-slate-600">
						This alert is resolved. Benchmark changes from the alert list are no longer
						available here — use Queens price history if you need to adjust again.
					</p>
				</div>
			)}

			<AlertProductContext alert={alert} />
			<AlertResolutionSection alert={alert} />

			{/* Related links */}
			<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
				<h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
					Related
				</h2>
				<div className="mt-2 flex flex-wrap gap-2">
					{alert.productId && (
						<button
							type="button"
							onClick={() => navigate(`/products/${alert.productId}/queens-prices`)}
							className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
						>
							Queens price history
						</button>
					)}
					{alert.productId && alert.surveyPeriodId && (
						<button
							type="button"
							onClick={() =>
								navigate(`/price-analysis?surveyPeriodId=${alert.surveyPeriodId}`)
							}
							className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
						>
							Price analysis
						</button>
					)}
					{alert.productId && (
						<button
							type="button"
							onClick={() => navigate(`/products/${alert.productId}`)}
							className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
						>
							Product details
						</button>
					)}
				</div>
			</div>

			{canResolve && (
				<div className="sticky bottom-4 z-10">
					<div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-md space-y-2">
						<p className="text-[11px] text-slate-500">
							<strong className="font-bold text-slate-700">Resolve alert</strong>{" "}
							closes this item on the Alerts list after you have reviewed it (or
							changed the benchmark). It records who closed it and an optional note —
							it does not change the Queens price by itself.
						</p>
						<button
							type="button"
							onClick={() => setShowResolveModal(true)}
							className="w-full rounded-xl bg-[#017C4D] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#015E3A] cursor-pointer"
						>
							Resolve alert
						</button>
					</div>
				</div>
			)}

			<AlertResolveModal
				isOpen={showResolveModal}
				onClose={() => {
					setShowResolveModal(false);
					setResolveError(null);
				}}
				onSubmit={handleResolve}
				isPending={resolveMutation.isPending}
				error={resolveError}
			/>

			<AlertBenchmarkChangeModal
				isOpen={showBenchmarkModal}
				onClose={() => setShowBenchmarkModal(false)}
				alert={alert}
				onSuccess={handleBenchmarkSuccess}
			/>
		</div>
	);
};
