import React, { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { SurveyPeriodSelector } from "@/features/survey/components/SurveyPeriodSelector.jsx";
import { apiClient } from "@/services/client.js";
import {
	downloadIntelligenceReportRequest,
	draftIntelligenceNotesRequest,
	readReportError,
} from "@/services/api/report.api.js";

const EMPTY_EVIDENCE = {
	storeId: "",
	location: "",
	gpsCoords: "",
	time: "",
	audio: "",
	proof: "",
	proofUrl: "",
};

const REPORT_TEMPLATES = [
	{
		id: "field_audit",
		label: "Daily field audit dashboard",
		hint: "Portrait daily layout with yesterday’s yellow override, blue standing Queens, and grey stock-out colors.",
	},
	{
		id: "classic",
		label: "Classic benchmark dashboard",
		hint: "Earlier landscape Queens vs competitor matrix.",
	},
];

const REPORT_CADENCES = [
	{ id: "daily", label: "Daily (up to 20 SKUs)", hint: "Daily-frequency fresh items, capped at 20 SKUs." },
	{ id: "weekly", label: "Weekly (up to 100 SKUs)", hint: "Daily + weekly tracks, capped at 100 SKUs." },
	{ id: "monthly", label: "Monthly (up to 500 SKUs)", hint: "All tracks, capped at 500 SKUs." },
];

const saveBlob = ({ blob, filename }) => {
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(url);
};

const asPdfBlob = (blob) =>
	blob?.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });

const rowFromLocation = (location) => ({
	...EMPTY_EVIDENCE,
	storeId: location?.id || "",
	location: location?.name || "",
	gpsCoords: location?.gps || "",
});

const combineGps = (row) =>
	[String(row.gpsCoords || "").trim(), String(row.time || "").trim()].filter(Boolean).join("\n");

export const IntelligenceReportModal = ({ onClose }) => {
	const [surveyPeriodId, setSurveyPeriodId] = useState("");
	const [template, setTemplate] = useState("field_audit");
	const [cadence, setCadence] = useState("daily");
	const [includeGraphs, setIncludeGraphs] = useState(false);
	const [advisory, setAdvisory] = useState("");
	const [observations, setObservations] = useState("");
	const [purchases, setPurchases] = useState("");
	const [locations, setLocations] = useState([]);
	const [evidence, setEvidence] = useState([{ ...EMPTY_EVIDENCE }]);
	const [busy, setBusy] = useState("");
	const [uploadingIndex, setUploadingIndex] = useState(null);
	const [previewFile, setPreviewFile] = useState(null);
	const [previewUrl, setPreviewUrl] = useState("");
	const [draft, setDraft] = useState(null);
	const [drafting, setDrafting] = useState(false);
	const previewFrameRef = useRef(null);
	const proofInputRefs = useRef({});

	const selectedTemplate = REPORT_TEMPLATES.find((item) => item.id === template) || REPORT_TEMPLATES[0];
	const selectedCadence = REPORT_CADENCES.find((item) => item.id === cadence) || REPORT_CADENCES[0];

	useEffect(() => {
		if (!surveyPeriodId) {
			setDraft(null);
			setLocations([]);
			setEvidence([{ ...EMPTY_EVIDENCE }]);
			return undefined;
		}
		let cancelled = false;
		setDrafting(true);
		draftIntelligenceNotesRequest(surveyPeriodId)
			.then((next) => {
				if (cancelled || !next) return;
				const nextLocations = Array.isArray(next.locations) ? next.locations : [];
				setDraft(next);
				setLocations(nextLocations);
				setAdvisory(next.advisory || "");
				setObservations(next.observations || "");
				setPurchases(next.purchases || "");
				setEvidence([rowFromLocation(nextLocations[0] || null)]);
			})
			.catch(async (error) => {
				if (!cancelled) toast.error(await readReportError(error));
			})
			.finally(() => {
				if (!cancelled) setDrafting(false);
			});
		return () => {
			cancelled = true;
		};
	}, [surveyPeriodId]);

	useEffect(() => {
		if (!previewFile?.blob) return undefined;
		const url = URL.createObjectURL(previewFile.blob);
		setPreviewUrl(url);
		return () => {
			URL.revokeObjectURL(url);
			setPreviewUrl("");
		};
	}, [previewFile]);

	const usedStoreIds = useMemo(
		() => new Set(evidence.map((row) => row.storeId).filter(Boolean)),
		[evidence],
	);

	const nextUnusedLocation = () =>
		locations.find((location) => !usedStoreIds.has(location.id)) || null;

	const updateEvidence = (index, field, value) => {
		setEvidence((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
	};

	const selectLocation = (index, storeId) => {
		const location = locations.find((item) => item.id === storeId);
		setEvidence((rows) =>
			rows.map((row, i) =>
				i === index
					? {
							...row,
							storeId: location?.id || "",
							location: location?.name || "",
							gpsCoords: location?.gps || "",
						}
					: row,
			),
		);
	};

	const addLocation = () => {
		const next = nextUnusedLocation();
		if (next) {
			setEvidence((rows) => [...rows, rowFromLocation(next)]);
			return;
		}
		if (locations.length) {
			toast("All survey stores are already listed. Pick another from the dropdown if needed.");
		}
		setEvidence((rows) => [...rows, { ...EMPTY_EVIDENCE }]);
	};

	const uploadProof = async (index, file) => {
		if (!file) return;
		if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
			toast.error("Upload a photo or PDF receipt.");
			return;
		}
		if (file.size > 10 * 1024 * 1024) {
			toast.error("File is too large. Maximum size is 10MB.");
			return;
		}

		setUploadingIndex(index);
		const toastId = toast.loading("Uploading proof…");
		try {
			const formData = new FormData();
			formData.append("proof", file);
			const res = await apiClient.post("/observations/upload-evidence", formData, {
				headers: { "Content-Type": "multipart/form-data" },
			});
			const url = res.data?.data?.url || "";
			setEvidence((rows) =>
				rows.map((row, i) =>
					i === index
						? {
								...row,
								proof: file.name,
								proofUrl: url,
							}
						: row,
				),
			);
			toast.success("Proof attached.", { id: toastId });
		} catch (error) {
			toast.error(error?.response?.data?.message || error?.message || "Upload failed", {
				id: toastId,
			});
		} finally {
			setUploadingIndex(null);
			const input = proofInputRefs.current[index];
			if (input) input.value = "";
		}
	};

	const notes = () => ({
		advisory,
		observations,
		purchases,
		evidence: evidence.map((row) => ({
			location: row.location,
			gps: combineGps(row),
			audio: row.audio,
			proof: row.proof || row.proofUrl || "",
		})),
	});

	const generate = async (format) => {
		if (!surveyPeriodId) {
			toast.error("Choose a survey period first.");
			return;
		}
		if (format === "pdf" && previewFile?.blob) {
			saveBlob({ blob: previewFile.blob, filename: previewFile.filename });
			toast.success("PDF report downloaded.");
			return;
		}
		setBusy(format);
		try {
			const file = await downloadIntelligenceReportRequest({
				surveyPeriodId,
				format,
				notes: notes(),
				template,
				cadence,
				includeGraphs,
			});
			saveBlob(file);
			toast.success(format === "docx" ? "Word report downloaded." : "PDF report downloaded.");
		} catch (error) {
			toast.error(await readReportError(error));
		} finally {
			setBusy("");
		}
	};

	const openPreview = async () => {
		if (!surveyPeriodId) {
			toast.error("Choose a survey period first.");
			return;
		}
		setBusy("preview");
		try {
			const file = await downloadIntelligenceReportRequest({
				surveyPeriodId,
				format: "pdf",
				notes: notes(),
				template,
				cadence,
				includeGraphs,
			});
			setPreviewFile({ blob: asPdfBlob(file.blob), filename: file.filename });
		} catch (error) {
			toast.error(await readReportError(error));
		} finally {
			setBusy("");
		}
	};

	const printPreview = () => {
		const frame = previewFrameRef.current;
		if (!frame?.contentWindow) return;
		frame.contentWindow.focus();
		frame.contentWindow.print();
	};

	if (previewFile) {
		return (
			<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-xs sm:p-4">
				<div className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl">
					<div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
						<div>
							<h2 className="text-sm font-black text-slate-900">Print preview</h2>
							<p className="mt-0.5 text-[11px] text-slate-500">
								This is the PDF that will download. Word uses the same pages, and you can still edit it after download.
							</p>
						</div>
						<div className="flex flex-wrap justify-end gap-2">
							<button
								type="button"
								onClick={() => setPreviewFile(null)}
								className="cursor-pointer rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600"
							>
								Back to notes
							</button>
							<button
								type="button"
								onClick={printPreview}
								className="cursor-pointer rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700"
							>
								Print
							</button>
							<button
								type="button"
								disabled={Boolean(busy)}
								onClick={() => generate("docx")}
								className="cursor-pointer rounded-xl border border-[#017C4D] px-3 py-2 text-xs font-bold text-[#017C4D] disabled:opacity-50"
							>
								{busy === "docx" ? "Preparing Word…" : "Download Word"}
							</button>
							<button
								type="button"
								onClick={() => generate("pdf")}
								className="cursor-pointer rounded-xl bg-[#A41821] px-3 py-2 text-xs font-bold text-white"
							>
								Download PDF
							</button>
						</div>
					</div>
					<iframe
						ref={previewFrameRef}
						title="Competitor price intelligence report preview"
						src={previewUrl || undefined}
						className="min-h-0 w-full flex-1 bg-slate-100"
					/>
				</div>
			</div>
		);
	}

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
			<div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl">
				<div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
					<div>
						<h2 className="text-base font-black text-slate-900">
							Competitor price intelligence report
						</h2>
						<p className="mt-1 text-[11px] text-slate-500">
							The price table comes from the survey period. The three notes start as the AI reading of that data. Change them with anything you saw on the visit, then open Print preview.
						</p>
					</div>
					<button type="button" onClick={onClose} className="cursor-pointer text-slate-400 hover:text-slate-700">
						✕
					</button>
				</div>

				<div className="mt-4 space-y-4 text-xs">
					<div>
						<label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
							Survey period
						</label>
						<SurveyPeriodSelector value={surveyPeriodId} onChange={setSurveyPeriodId} />
					</div>

					<div className="grid gap-3 sm:grid-cols-2">
						<label className="block">
							<span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
								Report template
							</span>
							<select
								value={template}
								onChange={(e) => {
									setTemplate(e.target.value);
									setPreviewFile(null);
								}}
								className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800"
							>
								{REPORT_TEMPLATES.map((item) => (
									<option key={item.id} value={item.id}>
										{item.label}
									</option>
								))}
							</select>
							<p className="mt-1 text-[11px] text-slate-500">{selectedTemplate.hint}</p>
						</label>

						<label className="block">
							<span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
								Report cadence / SKU scope
							</span>
							<select
								value={cadence}
								onChange={(e) => {
									setCadence(e.target.value);
									setPreviewFile(null);
								}}
								className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800"
							>
								{REPORT_CADENCES.map((item) => (
									<option key={item.id} value={item.id}>
										{item.label}
									</option>
								))}
							</select>
							<p className="mt-1 text-[11px] text-slate-500">{selectedCadence.hint}</p>
						</label>
					</div>

					<label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
						<input
							type="checkbox"
							checked={includeGraphs}
							onChange={(e) => {
								setIncludeGraphs(e.target.checked);
								setPreviewFile(null);
							}}
							className="mt-0.5"
						/>
						<span>
							<span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
								Add graphs
							</span>
							<span className="mt-0.5 block text-[11px] text-slate-500">
								Checked: add the portrait Queens vs store price graphs and variance chart. Unchecked: leave graphs out of the report.
							</span>
						</span>
					</label>

					<div className="flex items-center justify-between gap-2">
						<p className="text-[11px] text-slate-500">
							{drafting
								? "Reading the survey and drafting the notes…"
								: "These notes are the AI draft. Add what you observed in the field before you download."}
						</p>
						{draft && (
							<button
								type="button"
								onClick={() => {
									setAdvisory(draft.advisory || "");
									setObservations(draft.observations || "");
									setPurchases(draft.purchases || "");
								}}
								className="cursor-pointer shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-slate-600"
							>
								Restore AI draft
							</button>
						)}
					</div>

					<label className="block">
						<span className="mb-1.5 block font-bold text-slate-700">Strategic advisory</span>
						<textarea
							rows={3}
							value={advisory}
							onChange={(e) => setAdvisory(e.target.value)}
							placeholder="The AI draft appears after you choose a survey period."
							className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
						/>
					</label>

					<label className="block">
						<span className="mb-1.5 block font-bold text-slate-700">Key market observations</span>
						<span className="mb-1.5 block text-[11px] text-slate-500">Each line is a bullet. The words before the colon, and anything wrapped in **double asterisks**, print in bold.</span>
						<textarea
							rows={4}
							value={observations}
							onChange={(e) => setObservations(e.target.value)}
							placeholder="VAT differences, stock-outs, brand substitutions, and where Queens is competitive."
							className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
						/>
					</label>

					<label className="block">
						<span className="mb-1.5 block font-bold text-slate-700">Mystery shopping and receipts</span>
						<textarea
							rows={4}
							value={purchases}
							onChange={(e) => setPurchases(e.target.value)}
							placeholder="What was bought at each market, weights, receipt numbers, and totals."
							className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
						/>
					</label>

					<div className="space-y-2">
						<div className="flex items-center justify-between gap-2">
							<div>
								<p className="font-bold text-slate-700">Field evidence log</p>
								<p className="mt-0.5 text-[11px] text-slate-500">
									Stores load from the survey in alphabetical order. GPS comes from the visit; add the time yourself.
								</p>
							</div>
							<button
								type="button"
								onClick={addLocation}
								className="cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-slate-600"
							>
								Add location
							</button>
						</div>
						{evidence.map((row, index) => (
							<div key={index} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
								<select
									value={row.storeId}
									onChange={(e) => selectLocation(index, e.target.value)}
									className="rounded-lg border border-slate-200 bg-white px-2.5 py-2"
								>
									<option value="">Audit location</option>
									{locations.map((location) => (
										<option key={location.id} value={location.id}>
											{location.name}
										</option>
									))}
								</select>
								<input
									value={row.gpsCoords}
									readOnly
									placeholder="GPS from survey"
									title={row.gpsCoords || "No GPS on this survey visit yet"}
									className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-600"
								/>
								<input
									value={row.time}
									onChange={(e) => updateEvidence(index, "time", e.target.value)}
									placeholder="Visit time (e.g. 10:15 AM)"
									className="rounded-lg border border-slate-200 px-2.5 py-2"
								/>
								<input
									value={row.audio}
									onChange={(e) => updateEvidence(index, "audio", e.target.value)}
									placeholder="Hidden audio log"
									className="rounded-lg border border-slate-200 px-2.5 py-2"
								/>
								<div className="sm:col-span-2">
									<input
										ref={(el) => {
											proofInputRefs.current[index] = el;
										}}
										type="file"
										accept="image/*,application/pdf"
										className="hidden"
										onChange={(e) => uploadProof(index, e.target.files?.[0])}
									/>
									<div className="flex flex-wrap items-center gap-2">
										<button
											type="button"
											disabled={uploadingIndex === index}
											onClick={() => proofInputRefs.current[index]?.click()}
											className="cursor-pointer rounded-lg border border-slate-200 px-2.5 py-2 font-bold text-slate-700 disabled:opacity-50"
										>
											{uploadingIndex === index ? "Uploading…" : "Upload photo / receipt"}
										</button>
										{row.proof ? (
											<>
												<span className="truncate text-[11px] font-semibold text-slate-600">
													{row.proof}
												</span>
												<button
													type="button"
													onClick={() =>
														setEvidence((rows) =>
															rows.map((item, i) =>
																i === index ? { ...item, proof: "", proofUrl: "" } : item,
															),
														)
													}
													className="cursor-pointer text-[11px] font-bold text-[#A41821]"
												>
													Remove
												</button>
											</>
										) : (
											<span className="text-[11px] text-slate-400">Photos or receipt proof</span>
										)}
									</div>
								</div>
							</div>
						))}
					</div>
				</div>

				<div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
					<button
						type="button"
						onClick={onClose}
						className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
					>
						Cancel
					</button>
					<button
						type="button"
						disabled={Boolean(busy)}
						onClick={openPreview}
						className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-50"
					>
						{busy === "preview" ? "Preparing preview…" : "Print preview"}
					</button>
					<button
						type="button"
						disabled={Boolean(busy)}
						onClick={() => generate("docx")}
						className="cursor-pointer rounded-xl border border-[#017C4D] px-4 py-2 text-xs font-bold text-[#017C4D] disabled:opacity-50"
					>
						{busy === "docx" ? "Preparing Word…" : "Download Word"}
					</button>
					<button
						type="button"
						disabled={Boolean(busy)}
						onClick={() => generate("pdf")}
						className="cursor-pointer rounded-xl bg-[#A41821] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
					>
						{busy === "pdf" ? "Preparing PDF…" : "Download PDF"}
					</button>
				</div>
			</div>
		</div>
	);
};
