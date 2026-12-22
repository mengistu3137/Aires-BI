import React, { useEffect, useRef, useState } from "react";
import { formatPrice } from "../utils/alert.utils.js";
import { formatProductName } from "@/utils/formatters.js";
import { ConfirmDialog } from "@/components/ConfirmDialog.jsx";
import { useApplyRecommendedPrice } from "@/features/price-analysis/hooks/usePriceAnalysisMutations.js";
import { useCreateQueensPrice } from "@/features/queens-prices/hooks/useQueensPriceMutations.js";
import { useAuth } from "@/hooks/useAuth.js";
import toast from "react-hot-toast";

/**
 * Modal to change Queens benchmark from an alert, with an explicit confirm step.
 */
export const AlertBenchmarkChangeModal = ({
	isOpen,
	onClose,
	alert,
	onSuccess,
}) => {
	const { user } = useAuth();
	const [priceInput, setPriceInput] = useState("");
	const [confirmOpen, setConfirmOpen] = useState(false);
	const inputRef = useRef(null);

	const applyRecommended = useApplyRecommendedPrice();
	const createQueensPrice = useCreateQueensPrice();
	const isSaving = applyRecommended.isPending || createQueensPrice.isPending;

	useEffect(() => {
		if (!isOpen || !alert) return;
		const defaultPrice = alert.recommendedPrice ?? alert.queensPrice ?? "";
		setPriceInput(defaultPrice !== "" && defaultPrice != null ? String(defaultPrice) : "");
		setConfirmOpen(false);
		const t = setTimeout(() => {
			inputRef.current?.focus();
			inputRef.current?.select();
		}, 50);
		return () => clearTimeout(t);
	}, [isOpen, alert]);

	if (!isOpen || !alert) return null;

	const numericPrice = parseFloat(priceInput);
	const isValidPrice = Number.isFinite(numericPrice) && numericPrice > 0;

	const handleRequestSave = (e) => {
		e?.preventDefault();
		if (!isValidPrice) {
			toast.error("Please enter a valid price");
			return;
		}
		setConfirmOpen(true);
	};

	const handleConfirmSave = async () => {
		if (!isValidPrice) return;

		try {
			let savedPrice = numericPrice;
			const matchesRecommended =
				alert.analysisId &&
				alert.recommendedPrice != null &&
				Number(alert.recommendedPrice) === numericPrice;

			if (matchesRecommended) {
				const res = await applyRecommended.mutateAsync(alert.analysisId);
				savedPrice = res?.data?.newPrice ?? numericPrice;
			} else {
				await createQueensPrice.mutateAsync({
					productId: alert.productId,
					price: numericPrice,
					effectiveFrom: new Date(),
					source: `Alert benchmark update (${user?.name || "User"})`,
					notes: `Benchmark changed from alert ${alert.id}`,
					skipToast: true,
				});
				toast.success("Queens benchmark price updated");
			}

			setConfirmOpen(false);
			onSuccess?.({
				price: savedPrice,
				changedBy: user?.name || "User",
				changedAt: new Date().toISOString(),
				previousPrice: alert.queensPrice,
			});
			onClose();
		} catch {
			// Mutation toasts handle errors
		}
	};

	return (
		<>
			<div className="fixed inset-0 z-50 flex items-center justify-center p-4">
				<div
					className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
					onClick={() => {
						if (!isSaving) onClose();
					}}
				/>
				<div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl">
					<div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
						<div className="min-w-0">
							<p className="text-[10px] font-bold uppercase tracking-wider text-[#A41821]">
								Change Queens benchmark
							</p>
							<h2 className="mt-1 truncate text-base font-bold text-slate-900">
								{formatProductName(alert.product?.name)}
							</h2>
							<p className="text-[11px] text-slate-500">
								{alert.product?.category}
								{alert.product?.sku ? ` · SKU ${alert.product.sku}` : ""}
							</p>
						</div>
						<button
							type="button"
							onClick={onClose}
							disabled={isSaving}
							className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer disabled:opacity-40"
						>
							✕
						</button>
					</div>

					<form onSubmit={handleRequestSave} className="space-y-4 p-5">
						<div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
							<div>
								<p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
									Current Queens
								</p>
								<p className="mt-0.5 font-mono text-sm font-black text-slate-900">
									{formatPrice(alert.queensPrice)}
								</p>
							</div>
							<div>
								<p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
									Competitor avg
								</p>
								<p className="mt-0.5 font-mono text-sm font-bold text-slate-700">
									{formatPrice(alert.competitorAveragePrice ?? alert.competitorPrice)}
								</p>
							</div>
							<div>
								<p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
									Target index
								</p>
								<p className="mt-0.5 font-mono text-xs font-bold text-slate-700">
									{alert.targetIndex != null ? `${alert.targetIndex}%` : "—"}
								</p>
							</div>
							<div>
								<p className="text-[10px] font-bold uppercase tracking-wider text-[#017C4D]">
									Recommended
								</p>
								<p className="mt-0.5 font-mono text-xs font-black text-[#017C4D]">
									{formatPrice(alert.recommendedPrice)}
								</p>
							</div>
						</div>

						<div>
							<label className="mb-1 block text-xs font-bold text-slate-700">
								New Queens benchmark price
							</label>
							<div className="relative">
								<input
									ref={inputRef}
									type="text"
									inputMode="decimal"
									value={priceInput}
									onChange={(e) => {
										const val = e.target.value.replace(",", ".");
										if (/^\d*\.?\d{0,2}$/.test(val)) setPriceInput(val);
									}}
									className="w-full rounded-xl border-2 border-[#A41821] bg-white py-3.5 pl-4 pr-16 text-2xl font-black font-mono text-slate-900 shadow-xs focus:outline-hidden"
									placeholder="0.00"
								/>
								<span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono text-sm font-extrabold text-slate-500">
									ETB
								</span>
							</div>
						</div>

						<div className="flex gap-2">
							<button
								type="button"
								onClick={onClose}
								disabled={isSaving}
								className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
							>
								Cancel
							</button>
							<button
								type="submit"
								disabled={!isValidPrice || isSaving}
								className="flex-1 rounded-xl bg-[#A41821] px-4 py-3 text-xs font-bold text-white hover:bg-[#7F1219] cursor-pointer disabled:opacity-40"
							>
								Save benchmark
							</button>
						</div>
					</form>
				</div>
			</div>

			<ConfirmDialog
				open={confirmOpen}
				title="Warning: change benchmark price?"
				message={`You are about to change the Queens benchmark for ${formatProductName(alert.product?.name) || "this product"} to ${formatPrice(numericPrice)}.`}
				details="This updates the official benchmark used for competitor index calculations. Are you sure you want to continue?"
				confirmLabel="Yes, change price"
				cancelLabel="Go back"
				variant="danger"
				isConfirming={isSaving}
				onCancel={() => {
					if (!isSaving) setConfirmOpen(false);
				}}
				onConfirm={handleConfirmSave}
			/>
		</>
	);
};
