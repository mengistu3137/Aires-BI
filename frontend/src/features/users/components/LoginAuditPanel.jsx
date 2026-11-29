import React, { useEffect, useState } from "react";
import { Clock, Globe, LayoutGrid, LayoutList, LogIn, Users } from "lucide-react";
import { getLoginAuditRequest } from "@/services/api/auth.api.js";

const PAGE_SIZE = 8;

const ROLE_LABELS = {
	SUPER_ADMIN: "Aires Super Admin",
	ADMIN: "Aires Admin",
	AIRES_ANALYST: "Aires Analyst",
	FIELD_AUDITOR: "Field Auditor",
	QUEENS_GM: "General Manager",
	MANAGER: "Queens Admin",
	QUEENS_ANALYST: "Queens Analyst",
};

const formatWhen = (value) => {
	if (!value) return "—";
	return new Date(value).toLocaleString([], {
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
};

const formatStay = (seconds, stillSignedIn) => {
	if (stillSignedIn) return "Still signed in";
	const total = Number(seconds) || 0;
	if (total < 60) return "Under a minute";
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	if (hours > 0) return `${hours}h ${minutes}m`;
	return `${minutes}m`;
};

const formatDevice = (row) => {
	const os = [row.osName, row.osVersion].filter(Boolean).join(" ");
	const browser = [row.browserName, row.browserVersion?.split(".")[0]].filter(Boolean).join(" ");
	return [os || "Unknown", browser].filter(Boolean).join(" · ");
};

const StatCard = ({ icon: Icon, label, value, hint }) => (
	<div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
		<div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
			<Icon size={14} />
			{label}
		</div>
		<p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
		<p className="mt-1 text-xs text-slate-500">{hint}</p>
	</div>
);

const SessionCard = ({ row }) => (
	<article className="rounded-xl border border-slate-200 bg-white p-4">
		<div className="flex items-start justify-between gap-3">
			<div>
				<p className="font-semibold text-slate-900">{row.name}</p>
				<p className="text-xs text-slate-500">{ROLE_LABELS[row.role] || row.role}</p>
			</div>
			<span
				className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
					row.stillSignedIn ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
				}`}
			>
				{formatStay(row.durationSeconds, row.stillSignedIn)}
			</span>
		</div>
		<dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
			<div>
				<dt className="text-slate-400">Signed in</dt>
				<dd className="font-medium text-slate-700">{formatWhen(row.loginAt)}</dd>
			</div>
			<div>
				<dt className="text-slate-400">Signed out</dt>
				<dd className="font-medium text-slate-700">
					{row.stillSignedIn ? "Still signed in" : formatWhen(row.logoutAt)}
				</dd>
			</div>
			<div>
				<dt className="text-slate-400">IP address</dt>
				<dd className="font-mono text-slate-700">{row.ipAddress || "—"}</dd>
			</div>
			<div>
				<dt className="text-slate-400">Location</dt>
				<dd className="font-medium text-slate-700">{row.location || "—"}</dd>
			</div>
			<div className="col-span-2">
				<dt className="text-slate-400">Device</dt>
				<dd className="font-medium text-slate-700">{formatDevice(row)}</dd>
			</div>
		</dl>
	</article>
);

const LoginAuditPanel = () => {
	const [page, setPage] = useState(1);
	const [view, setView] = useState("table");
	const [result, setResult] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	useEffect(() => {
		let active = true;
		setLoading(true);
		setError("");
		getLoginAuditRequest({ page, limit: PAGE_SIZE })
			.then((response) => {
				if (active) setResult(response.data);
			})
			.catch(() => {
				if (active) setError("The login history could not be loaded.");
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, [page]);

	const summary = result?.summary || {};
	const rows = result?.data || [];
	const meta = result?.meta || { page: 1, totalPages: 1, total: 0 };
	const averageStay = formatStay(summary.averageStaySeconds, false);

	return (
		<div className="space-y-4">
			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<StatCard icon={Users} label="Signed in now" value={summary.signedInNow ?? "—"} hint="Seen in the last 15 minutes" />
				<StatCard icon={LogIn} label="Sign-ins today" value={summary.sessionsToday ?? "—"} hint="Since midnight on this server" />
				<StatCard icon={Clock} label="Average stay" value={summary.averageStaySeconds == null ? "—" : averageStay} hint="Closed sessions only" />
				<StatCard icon={Globe} label="People today" value={summary.peopleToday ?? "—"} hint="Different accounts that signed in" />
			</div>

			<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
				<div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<h3 className="text-sm font-bold text-slate-900">Sign-in history</h3>
						<p className="text-xs text-slate-500">Who signed in, from where, and when they signed out.</p>
					</div>
					<div className="flex w-fit rounded-xl bg-slate-100 p-1 text-xs font-bold">
						<button
							type="button"
							onClick={() => setView("table")}
							className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
								view === "table" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
							}`}
						>
							<LayoutList size={14} />
							Table
						</button>
						<button
							type="button"
							onClick={() => setView("card")}
							className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
								view === "card" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
							}`}
						>
							<LayoutGrid size={14} />
							Card
						</button>
					</div>
				</div>
				{error ? <p className="px-4 py-6 text-sm text-rose-600">{error}</p> : null}
				{loading ? <p className="px-4 py-6 text-sm text-slate-500">Loading sign-ins…</p> : null}
				{!loading && !error && rows.length === 0 ? (
					<p className="px-4 py-6 text-sm text-slate-500">No sign-ins have been recorded yet. The next login will appear here.</p>
				) : null}
				{!loading && rows.length > 0 && view === "card" ? (
					<div className="grid gap-3 p-4 sm:grid-cols-2">
						{rows.map((row) => (
							<SessionCard key={row.id} row={row} />
						))}
					</div>
				) : null}
				{!loading && rows.length > 0 && view === "table" ? (
					<div className="overflow-x-auto">
						<table className="min-w-full text-left text-sm">
							<thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
								<tr>
									<th className="px-4 py-3">Staff</th>
									<th className="px-4 py-3">Signed in</th>
									<th className="px-4 py-3">Signed out</th>
									<th className="px-4 py-3">Stay</th>
									<th className="px-4 py-3">IP address</th>
									<th className="px-4 py-3">Location</th>
									<th className="px-4 py-3">Device</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100">
								{rows.map((row) => (
									<tr key={row.id}>
										<td className="px-4 py-3">
											<p className="font-semibold text-slate-900">{row.name}</p>
											<p className="text-xs text-slate-500">{ROLE_LABELS[row.role] || row.role}</p>
										</td>
										<td className="whitespace-nowrap px-4 py-3 text-slate-700">{formatWhen(row.loginAt)}</td>
										<td className="whitespace-nowrap px-4 py-3 text-slate-700">
											{row.stillSignedIn ? "Still signed in" : formatWhen(row.logoutAt)}
										</td>
										<td className="whitespace-nowrap px-4 py-3 text-slate-700">
											{formatStay(row.durationSeconds, row.stillSignedIn)}
										</td>
										<td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">{row.ipAddress || "—"}</td>
										<td className="px-4 py-3 text-slate-600">{row.location || "—"}</td>
										<td className="px-4 py-3 text-slate-600">{formatDevice(row)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				) : null}
			</div>

			{!loading && !error ? (
				<div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:flex-row">
					<p className="text-[11px] font-semibold text-slate-500">
						Page <span className="font-mono font-bold text-slate-700">{meta.page}</span> of{" "}
						<span className="font-mono font-bold text-slate-700">{meta.totalPages}</span>
						{" · "}
						<span className="font-mono font-bold text-slate-700">{meta.total}</span> sign-ins
					</p>
					<div className="flex items-center gap-1.5">
						<button
							type="button"
							onClick={() => setPage(1)}
							disabled={page <= 1}
							className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
						>
							«
						</button>
						<button
							type="button"
							onClick={() => setPage((current) => Math.max(1, current - 1))}
							disabled={page <= 1}
							className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
						>
							Previous
						</button>
						<button
							type="button"
							onClick={() => setPage((current) => current + 1)}
							disabled={page >= meta.totalPages}
							className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
						>
							Next
						</button>
						<button
							type="button"
							onClick={() => setPage(meta.totalPages)}
							disabled={page >= meta.totalPages}
							className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
						>
							»
						</button>
					</div>
				</div>
			) : null}
		</div>
	);
};

export default LoginAuditPanel;
