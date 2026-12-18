import React, { useState, useEffect } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useUsers } from "../hooks/useUsers.js";
import { useAuth } from "@/hooks/useAuth.js";
import { useAuthStore } from "@/stores/auth/auth.store.js";
import { normalizeEthiopianPhone } from "@/utils/phone.utils.js";
import { impersonateUserRequest } from "@/services/api/auth.api.js";
import { ConfirmDialog } from "@/components/ConfirmDialog.jsx";
import toast from "react-hot-toast";

import {
	PERMISSIONS,
	DEFAULT_ROLE_PERMISSIONS,
	getStoredPermissions,
	saveStoredPermissions,
	canRoleViewPage,
	saveRolePageAccess,
} from "@/permissions/permissions.js";
import { NAVIGATION } from "@/app/config/navigation.js";

const RoleSelectOptions = ({ includeSuperAdmin }) => (
	<>
		<optgroup label="Aires">
			<option value="ADMIN">Aires Admin</option>
			<option value="AIRES_ANALYST">Aires Analyst</option>
			<option value="FIELD_AUDITOR">Field Auditor</option>
			{includeSuperAdmin ? <option value="SUPER_ADMIN">Aires Super Admin</option> : null}
		</optgroup>
		<optgroup label="Queens">
			<option value="MANAGER">Queens Admin</option>
			<option value="QUEENS_MARKETING">Marketing</option>
			<option value="QUEENS_PURCHASING">Purchasing</option>
			<option value="QUEENS_PRICE_CONTROLLER">Price Controller</option>
			<option value="QUEENS_SOURCING">Sourcing</option>
		</optgroup>
	</>
);

const PRIVILEGE_GROUPS = [
	{
		label: "Aires",
		roles: [
			{ id: "ADMIN", label: "Aires Admin" },
			{ id: "AIRES_ANALYST", label: "Aires Analyst" },
			{ id: "FIELD_AUDITOR", label: "Field Auditor" },
		],
	},
	{
		label: "Queens",
		roles: [
			{ id: "MANAGER", label: "Queens Admin" },
			{ id: "QUEENS_MARKETING", label: "Marketing" },
			{ id: "QUEENS_PURCHASING", label: "Purchasing" },
			{ id: "QUEENS_PRICE_CONTROLLER", label: "Price Controller" },
			{ id: "QUEENS_SOURCING", label: "Sourcing" },
		],
	},
];

const roleLabel = (role) => {
	const match = PRIVILEGE_GROUPS.flatMap((group) => group.roles).find((item) => item.id === role);
	if (match) return match.label;
	if (role === "SUPER_ADMIN") return "Super Admin";
	return role;
};

const PAGE_SIZE = 20;

const ACTION_DESCRIPTIONS = [
	{
		id: PERMISSIONS.GENERATE_INTELLIGENCE_REPORT,
		label: "Generate Competitor Price Report",
		description:
			"Permits building the competitor price intelligence report from the dashboard, previewing it, and downloading PDF or Word. Leave unchecked to hide the report.",
	},
	{
		id: PERMISSIONS.CREATE_PRODUCT,
		label: "Add New Product",
		description:
			"Permits adding a product to the master catalog. Leave unchecked for a view-only catalog.",
	},
	{
		id: PERMISSIONS.EDIT_PRODUCT,
		label: "Edit Product",
		description:
			"Permits changing an existing product's details. Leave unchecked to keep catalog details view-only.",
	},
	{
		id: PERMISSIONS.DELETE_PRODUCT,
		label: "Delete / Archive Product",
		description:
			"Permits permanently deleting a product or archiving it when history blocks deletion. Leave unchecked for view-only.",
	},
	{
		id: PERMISSIONS.EDIT_BENCHMARKS,
		label: "Update Queens Benchmark Prices",
		description:
			"Permits setting and updating Queens benchmark prices. Leave unchecked for view-only access.",
	},
	{
		id: PERMISSIONS.CREATE_STORE,
		label: "Register Competitor Store",
		description:
			"Permits adding a new competitor store location. Leave unchecked to hide Register Store.",
	},
	{
		id: PERMISSIONS.EDIT_STORE,
		label: "Edit Competitor Store",
		description:
			"Permits changing store name, address, type, and GPS. Leave unchecked for view-only stores.",
	},
	{
		id: PERMISSIONS.DEACTIVATE_STORE,
		label: "Activate / Deactivate Store",
		description:
			"Permits moving a store between Active and Archived. Leave unchecked to keep status read-only.",
	},
	{
		id: PERMISSIONS.DELETE_STORE,
		label: "Delete Competitor Store",
		description:
			"Permits removing a store record. Leave unchecked to hide Delete on stores.",
	},
	{
		id: PERMISSIONS.FINAL_QC_APPROVAL,
		label: "Approve & Reject Observations",
		description:
			"Permits marking a visit for review, and approving or rejecting field price captures. Leave unchecked for view-only visits.",
	},
	{
		id: PERMISSIONS.DISPATCH_SURVEYS,
		label: "Dispatch Store Surveys & Cycles",
		description: "Permits assigning stores, product checklists, and auditors.",
	},
	{
		id: PERMISSIONS.RUN_ANALYSIS_MODELS,
		label: "Recalculate Price Analysis",
		description: "Permits recalculating competitive price variance algorithms.",
	},
	{
		id: PERMISSIONS.MANAGE_USERS,
		label: "User Account Administration",
		description:
			"Permits creating users, resetting passwords, and changing roles.",
	},
	{
		id: PERMISSIONS.EXPORT_DATA,
		label: "Export Reports (Excel & PDF)",
		description: "Permits generating and downloading analytics reports.",
	},
];

const AVATAR_COLORS = ["#A41821", "#017C4D", "#1e293b", "#b45309", "#1d4ed8", "#7c3aed"];

const initialsFor = (name) => {
	const parts = String(name || "?").trim().split(/\s+/).slice(0, 2);
	return parts.map((part) => part[0] || "").join("").toUpperCase();
};

const colorFor = (name) => {
	let hash = 0;
	for (const char of String(name || "")) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

const UserAvatar = ({ name, size = "md", onClick, title }) => {
	const sizeClass = size === "lg" ? "h-14 w-14 text-sm" : "h-9 w-9 text-[11px]";
	const face = (
		<span
			className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${sizeClass}`}
			style={{ backgroundColor: colorFor(name) }}
		>
			{initialsFor(name)}
		</span>
	);
	if (!onClick) return face;
	return (
		<button
			type="button"
			onClick={onClick}
			title={title || `Open ${name}'s details`}
			className="rounded-full transition hover:ring-2 hover:ring-[#A41821]/30 focus:outline-none focus:ring-2 focus:ring-[#A41821]/40 cursor-pointer"
		>
			{face}
		</button>
	);
};

const LocationPermissionBadge = ({ role, permission }) => {
	if (role !== "FIELD_AUDITOR") {
		return (
			<span className="text-slate-400 font-mono text-[10px]">N/A (Staff)</span>
		);
	}

	const perm = (permission || "NOT_REQUESTED").toUpperCase();
	const isAllowed = perm === "ALLOWED" || perm === "GRANTED";
	const isDenied = perm === "DENIED";
	const isPrompt = perm === "PROMPT";

	let badgeStyle = "bg-slate-100 text-slate-500 border-slate-200";
	let dotStyle = "bg-slate-400";
	let label = "Not Requested";

	if (isAllowed) {
		badgeStyle = "bg-emerald-50 text-[#017C4D] border-emerald-200";
		dotStyle = "bg-[#017C4D]";
		label = "Allowed";
	} else if (isDenied) {
		badgeStyle = "bg-red-50 text-[#A41821] border-red-200";
		dotStyle = "bg-[#A41821]";
		label = "Denied";
	} else if (isPrompt) {
		badgeStyle = "bg-amber-50 text-amber-700 border-amber-200";
		dotStyle = "bg-amber-500";
		label = "Prompt Pending";
	}

	return (
		<span
			className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition-colors duration-300 ${badgeStyle}`}
		>
			<span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} />
			{label}
		</span>
	);
};

const DEFAULT_CREATE_FORM = {
	name: "",
	phone: "",
	email: "",
	password: "",
	role: "FIELD_AUDITOR",
};

export const UsersPage = () => {
	const navigate = useNavigate();
	const {
		user: currentUser,
		isAdmin,
		isSuperAdmin,
		canImpersonate,
		isAuditor,
		isImpersonating,
		impersonate,
	} = useAuth();
	const [searchParams, setSearchParams] = useSearchParams();

	// Primary View Tab: 'USERS' or 'PRIVILEGES'
	const [activeTab, setActiveTab] = useState("USERS");

	const page = Math.max(1, Number(searchParams.get("page") || 1));

	const setPage = (next) => {
		const nextParams = new URLSearchParams(searchParams);
		if (next <= 1) nextParams.delete("page");
		else nextParams.set("page", String(next));
		setSearchParams(nextParams, { replace: true });
	};

	const {
		users = [],
		meta = { total: 0, totalPages: 1 },
		isLoading,
		isFetching,
		createUser,
		updateUser,
		deleteUser,
	} = useUsers({ page, limit: PAGE_SIZE });

	if (!isAdmin && !isImpersonating) {
		return <Navigate to={isAuditor ? "/audits" : "/dashboard"} replace />;
	}

	const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
	const [editingUser, setEditingUser] = useState(null);
	const [selectedUser, setSelectedUser] = useState(null);
	const [deleteCandidate, setDeleteCandidate] = useState(null);
	const [isDeletingUser, setIsDeletingUser] = useState(false);
	const [isImpersonatingLoading, setIsImpersonatingLoading] = useState(false);

	const [showCreatePassword, setShowCreatePassword] = useState(false);
	const [showEditPassword, setShowEditPassword] = useState(false);

	const [createFormData, setCreateFormData] = useState(DEFAULT_CREATE_FORM);
	const [editFormData, setEditFormData] = useState({
		name: "",
		phone: "+251",
		email: "",
		password: "",
		role: "FIELD_AUDITOR",
		active: true,
	});

	const handleOpenEditModal = (u) => {
		setEditingUser(u);
		setShowEditPassword(false);
		setEditFormData({
			name: u.name || "",
			phone: normalizeEthiopianPhone(u.phone || ""),
			email: u.email || "",
			password: "",
			role: u.role || "FIELD_AUDITOR",
			active: u.active !== false,
		});
	};

	const handleToggleActive = async (u) => {
		try {
			await updateUser({
				id: u.id,
				updates: { active: !u.active },
			});
			toast.success(`User account ${u.active ? "deactivated" : "activated"}`);
			setSelectedUser((current) =>
				current?.id === u.id ? { ...current, active: !u.active } : current,
			);
		} catch {
			// Handled in toast
		}
	};

	// Reusable Modal Confirmation
	const handleConfirmDelete = async () => {
		if (!deleteCandidate) return;
		setIsDeletingUser(true);
		try {
			const res = await deleteUser(deleteCandidate.id);
			if (res?.data?.deactivated) {
				toast(res.data.message, { icon: "ℹ️", duration: 5000 });
			} else {
				toast.success("User deleted successfully");
			}
			setDeleteCandidate(null);
		} catch (err) {
			toast.error(err.message || "Failed to delete user");
		} finally {
			setIsDeletingUser(false);
		}
	};

	const handleCreateSubmit = async (e) => {
		e.preventDefault();

		const phone = createFormData.phone.trim();
		const email = createFormData.email.trim();

		if (!phone && !email) {
			toast.error("Please provide either a phone number or an email address");
			return;
		}

		if (phone && phone.length !== 13) {
			toast.error(
				"Please enter a valid 9-digit Ethiopian mobile number (+2519... or 09...)",
			);
			return;
		}

		try {
			await createUser({
				...createFormData,
				phone: phone || undefined,
				email: email || undefined,
			});
			setIsCreateModalOpen(false);
			setShowCreatePassword(false);
			setCreateFormData(DEFAULT_CREATE_FORM);
			toast.success("User account created successfully");
		} catch {
			// Handled by mutation toast
		}
	};

	const handleEditSubmit = async (e) => {
		e.preventDefault();
		if (!editingUser) return;

		const phone = editFormData.phone?.trim() || "";
		const email = editFormData.email?.trim() || "";

		if (!phone && !email) {
			toast.error("Please provide either a phone number or an email address");
			return;
		}

		if (phone && phone !== "+251" && phone.length !== 13) {
			toast.error(
				"Please enter a valid 9-digit Ethiopian mobile number (+2519... or 09...)",
			);
			return;
		}

		try {
			const updates = {
				name: editFormData.name.trim(),
				phone: phone && phone !== "+251" ? phone : null,
				email: email || null,
				role: editFormData.role,
				active: editFormData.active,
			};

			if (editFormData.password && editFormData.password.trim().length > 0) {
				updates.password = editFormData.password.trim();
			}

			await updateUser({ id: editingUser.id, updates });
			setEditingUser(null);
			setShowEditPassword(false);
			toast.success("User profile updated successfully");
		} catch {
			// Handled by mutation toast
		}
	};

	const handleImpersonate = async (targetUser) => {
		if (targetUser.id === currentUser?.id) {
			toast.error("You are already signed into this account");
			return;
		}

		setIsImpersonatingLoading(true);
		const toastId = toast.loading(`Signing in as ${targetUser.name}...`);

		try {
			const res = await impersonateUserRequest(targetUser.id);
			const { token, user: impersonatedUserData, impersonator } = res.data;

			const store = useAuthStore.getState();

			if (typeof impersonate === "function") {
				impersonate({
					targetUser: impersonatedUserData,
					token,
					impersonator,
				});
			} else if (typeof store.impersonate === "function") {
				store.impersonate({
					targetUser: impersonatedUserData,
					token,
					impersonator,
				});
			} else {
				store.setAuth({ user: impersonatedUserData, token });
			}

			toast.success(`Signed in on behalf of ${targetUser.name}`, {
				id: toastId,
			});

			if (targetUser.role === "FIELD_AUDITOR") {
				navigate("/audits");
			} else {
				navigate("/dashboard");
			}
		} catch (err) {
			toast.error(
				err?.response?.data?.message || err?.message || "Impersonation failed",
				{
					id: toastId,
				},
			);
		} finally {
			setIsImpersonatingLoading(false);
		}
	};

	const formatRoleBadge = (r) => {
		if (r === "SUPER_ADMIN")
			return { label: "Aires Super Admin", style: "bg-[#A41821] text-white" };
		if (r === "ADMIN")
			return { label: "Aires Admin", style: "bg-slate-800 text-white" };
		if (r === "AIRES_ANALYST")
			return { label: "Aires Analyst", style: "bg-slate-100 text-slate-800 border border-slate-200" };
		if (r === "MANAGER")
			return {
				label: "Queens Admin",
				style: "bg-emerald-50 text-[#017C4D] border border-emerald-200",
			};
		if (r === "QUEENS_MARKETING")
			return { label: "Marketing", style: "bg-emerald-50 text-emerald-800 border border-emerald-100" };
		if (r === "QUEENS_PURCHASING")
			return { label: "Purchasing", style: "bg-emerald-50 text-emerald-800 border border-emerald-100" };
		if (r === "QUEENS_PRICE_CONTROLLER")
			return { label: "Price Controller", style: "bg-emerald-50 text-emerald-800 border border-emerald-100" };
		if (r === "QUEENS_SOURCING")
			return { label: "Sourcing", style: "bg-emerald-50 text-emerald-800 border border-emerald-100" };
		return {
			label: "Field Auditor",
			style: "bg-blue-50 text-blue-700 border border-blue-200",
		};
	};

	if (isLoading) {
		return (
			<div className="flex h-96 items-center justify-center">
				<div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A41821] border-t-transparent" />
			</div>
		);
	}

	return (
		<div className="mx-auto max-w-6xl space-y-5 pb-16 px-1 sm:px-0">
			{/* Top Banner */}
			<div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<div className="flex items-center gap-2">
						<h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
							User Access &amp; Role Management
						</h1>
						<span className="rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-[9px] sm:text-[10px] font-bold text-[#A41821] uppercase tracking-wider">
							{isSuperAdmin ? "Aires Super Admin" : "Aires Administrator"}
						</span>
					</div>
					<p className="text-xs text-slate-500 mt-0.5">
						Manage platform staff accounts, assign roles, and configure security
						permissions
					</p>
				</div>

				{activeTab === "USERS" && (
					<button
						type="button"
						onClick={() => {
							setCreateFormData(DEFAULT_CREATE_FORM);
							setShowCreatePassword(false);
							setIsCreateModalOpen(true);
						}}
						className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#A41821] hover:bg-[#7F1219] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
					>
						<span className="text-sm font-bold">+</span>
						Add User
					</button>
				)}
			</div>

			{/* Primary Section Switcher Tabs */}
			<div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold w-fit">
				<button
					type="button"
					onClick={() => setActiveTab("USERS")}
					className={`rounded-lg px-4 py-2 transition cursor-pointer ${
						activeTab === "USERS"
							? "bg-white text-slate-900 shadow-2xs"
							: "text-slate-600 hover:text-slate-900"
					}`}
				>
					 User Accounts ({meta.total || users.length})
				</button>

				<button
					type="button"
					onClick={() => setActiveTab("PRIVILEGES")}
					className={`rounded-lg px-4 py-2 transition cursor-pointer ${
						activeTab === "PRIVILEGES"
							? "bg-white text-slate-900 shadow-2xs"
							: "text-slate-600 hover:text-slate-900"
					}`}
				>
					Grant Privileges
				</button>
			</div>

			{/* TAB 1: USERS LIST */}
			{activeTab === "USERS" && (
				<>
					{/* Desktop Table View */}
					<div className="hidden md:block rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
						<div className="overflow-x-auto">
							<table className="w-full text-left text-xs">
								<thead className="bg-slate-50 text-slate-500 border-b border-slate-100 uppercase tracking-wider font-semibold text-[10px]">
									<tr>
										<th className="px-4 py-3">Staff Member</th>
										<th className="px-4 py-3">Role &amp; Organization</th>
										<th className="px-4 py-3">Phone</th>
										<th className="px-4 py-3">GPS Status</th>
										<th className="px-4 py-3">Activity</th>
										<th className="px-4 py-3">Status</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100 text-slate-700">
									{users.map((u) => {
										const isSelf = u.id === currentUser?.id;
										const badge = formatRoleBadge(u.role);

										return (
											<tr
												key={u.id}
												className="hover:bg-slate-50/75 transition"
											>
												<td className="px-4 py-3">
													<div className="flex items-center gap-3 min-w-0">
														<UserAvatar
															name={u.name}
															onClick={() => setSelectedUser(u)}
															title={`Open ${u.name}'s details and actions`}
														/>
														<div className="min-w-0">
															<div className="font-bold text-slate-900 flex items-center gap-1.5">
																<button
																	type="button"
																	onClick={() => setSelectedUser(u)}
																	className="truncate text-left hover:text-[#A41821] cursor-pointer"
																>
																	{u.name}
																</button>
																{isSelf && (
																	<span className="rounded bg-slate-200 px-1 py-0.2 text-[9px] font-bold text-slate-700 font-mono">
																		YOU
																	</span>
																)}
															</div>
															<span className="text-[11px] text-slate-400 block truncate">
																{u.email || "No email assigned"}
															</span>
														</div>
													</div>
												</td>
												<td className="px-4 py-3">
													<span
														className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${badge.style}`}
													>
														{badge.label}
													</span>
												</td>
												<td className="px-4 py-3 font-mono text-slate-600 font-semibold">
													{u.phone}
												</td>

												<td className="px-4 py-3">
													<LocationPermissionBadge
														role={u.role}
														permission={u.locationPermission}
													/>
												</td>

												<td className="px-4 py-3">
													<span className="text-slate-600 font-medium">
														{u.stats?.assignments || 0} assignments •{" "}
														{u.stats?.createdAudits || 0} audits
													</span>
												</td>
												<td className="px-4 py-3">
													<span
														className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
															u.active
																? "bg-emerald-50 text-[#017C4D]"
																: "bg-slate-100 text-slate-400"
														}`}
													>
														<span
															className={`h-1.5 w-1.5 rounded-full ${
																u.active ? "bg-[#017C4D]" : "bg-slate-400"
															}`}
														/>
														{u.active ? "Active" : "Inactive"}
													</span>
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
					</div>

					{/* Mobile Card List View */}
					<div className="space-y-3 md:hidden">
						{users.map((u) => {
							const isSelf = u.id === currentUser?.id;
							const badge = formatRoleBadge(u.role);

							return (
								<button
									key={u.id}
									type="button"
									onClick={() => setSelectedUser(u)}
									className="w-full text-left rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 transition hover:border-slate-300 cursor-pointer"
								>
									<div className="flex items-start justify-between gap-2">
										<div className="flex items-center gap-3 min-w-0 flex-1">
											<UserAvatar name={u.name} />
											<div className="min-w-0 flex-1">
												<div className="font-bold text-slate-900 text-sm truncate flex items-center gap-1.5">
													<span>{u.name}</span>
													{isSelf && (
														<span className="rounded bg-slate-200 px-1 py-0.2 text-[9px] font-bold text-slate-700 font-mono">
															YOU
														</span>
													)}
												</div>
												<div className="text-[11px] text-slate-400 truncate">
													{u.email || "No email assigned"}
												</div>
											</div>
										</div>

										<div className="flex flex-col items-end gap-1 flex-none">
											<span
												className={`inline-flex rounded-md px-2 py-0.5 text-[9px] font-bold ${badge.style}`}
											>
												{badge.label}
											</span>
											<span
												className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold ${
													u.active
														? "bg-emerald-50 text-[#017C4D]"
														: "bg-slate-100 text-slate-400"
												}`}
											>
												<span
													className={`h-1.5 w-1.5 rounded-full ${
														u.active ? "bg-[#017C4D]" : "bg-slate-400"
													}`}
												/>
												{u.active ? "Active" : "Inactive"}
											</span>
										</div>
									</div>

									<div className="grid grid-cols-2 gap-2 text-xs bg-slate-50/70 rounded-xl p-2.5 border border-slate-100">
										<div>
											<span className="text-slate-400 block text-[9px] uppercase font-bold tracking-wider">
												Phone
											</span>
											<span className="font-mono font-semibold text-slate-700">
												{u.phone}
											</span>
										</div>
										<div>
											<span className="text-slate-400 block text-[9px] uppercase font-bold tracking-wider">
												GPS Status
											</span>
											<div className="mt-0.5">
												<LocationPermissionBadge
													role={u.role}
													permission={u.locationPermission}
												/>
											</div>
										</div>
									</div>

									<div className="text-[11px] text-slate-500 font-medium">
										{u.stats?.assignments || 0} assignments •{" "}
										{u.stats?.createdAudits || 0} audits
										<span className="ml-2 text-[#A41821] font-semibold">
											Tap for actions →
										</span>
									</div>
								</button>
							);
						})}
					</div>

					{/* Pagination footer */}
					{!isLoading && meta.totalPages > 1 && (
						<div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row">
							<p className="text-[11px] font-semibold text-slate-500">
								Page{" "}
								<span className="font-mono font-bold text-slate-700">
									{meta.page}
								</span>{" "}
								of{" "}
								<span className="font-mono font-bold text-slate-700">
									{meta.totalPages}
								</span>{" "}
								·{" "}
								<span className="font-mono font-bold text-slate-700">
									{meta.total}
								</span>{" "}
								total users
							</p>

							<div className="flex items-center gap-1.5">
								<button
									type="button"
									onClick={() => setPage(1)}
									disabled={meta.page <= 1 || isFetching}
									className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
								>
									«
								</button>
								<button
									type="button"
									onClick={() => setPage(meta.page - 1)}
									disabled={meta.page <= 1 || isFetching}
									className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
								>
									Previous
								</button>

								<button
									type="button"
									onClick={() => setPage(meta.page + 1)}
									disabled={meta.page >= meta.totalPages || isFetching}
									className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
								>
									Next
								</button>
								<button
									type="button"
									onClick={() => setPage(meta.totalPages)}
									disabled={meta.page >= meta.totalPages || isFetching}
									className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
								>
									»
								</button>
							</div>
						</div>
					)}
				</>
			)}

			{/* TAB 2: PRIVILEGES & PERMISSIONS MATRIX */}
			{activeTab === "PRIVILEGES" && <PrivilegesManagementTab />}

			{/* Add User Modal */}
			{isCreateModalOpen && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in">
					<div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-xl border border-slate-100 space-y-4 my-auto max-h-[90vh] flex flex-col">
						<div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-none">
							<h2 className="text-base font-bold text-slate-900">
								Add Platform User
							</h2>
							<button
								type="button"
								onClick={() => setIsCreateModalOpen(false)}
								className="text-slate-400 hover:text-slate-600 cursor-pointer p-1"
							>
								✕
							</button>
						</div>

						<form
							onSubmit={handleCreateSubmit}
							className="space-y-3.5 text-xs overflow-y-auto flex-1 pr-1"
						>
							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									Full Name
								</label>
								<input
									type="text"
									required
									placeholder="e.g. Abraham Tefera"
									value={createFormData.name}
									onChange={(e) =>
										setCreateFormData({
											...createFormData,
											name: e.target.value,
										})
									}
									className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden"
								/>
							</div>

							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									Phone Number
								</label>
								<input
									type="tel"
									placeholder="+251911223344"
									value={createFormData.phone}
									onChange={(e) =>
										setCreateFormData({
											...createFormData,
											phone: normalizeEthiopianPhone(e.target.value),
										})
									}
									className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono font-semibold text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden"
								/>
							</div>

							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									Email
								</label>
								<input
									type="email"
									placeholder="name@aires.et"
									value={createFormData.email}
									onChange={(e) =>
										setCreateFormData({
											...createFormData,
											email: e.target.value,
										})
									}
									className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden"
								/>
							</div>

							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									Password
								</label>
								<div className="relative">
									<input
										type={showCreatePassword ? "text" : "password"}
										required
										placeholder="••••••••"
										value={createFormData.password}
										onChange={(e) =>
											setCreateFormData({
												...createFormData,
												password: e.target.value,
											})
										}
										className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-sm text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden"
									/>
									<button
										type="button"
										tabIndex={-1}
										onClick={() => setShowCreatePassword(!showCreatePassword)}
										className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 transition cursor-pointer"
									>
										{showCreatePassword ? "Hide" : "Show"}
									</button>
								</div>
								<p className="mt-1 text-[11px] leading-relaxed text-slate-500">
									They will be asked to replace this password the first time they sign in.
								</p>
							</div>

							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									System Role
								</label>
								<select
									value={createFormData.role}
									onChange={(e) =>
										setCreateFormData({
											...createFormData,
											role: e.target.value,
										})
									}
									className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden cursor-pointer"
								>
									<RoleSelectOptions includeSuperAdmin={isSuperAdmin} />
								</select>
							</div>

							<div className="flex justify-end gap-2 pt-3 border-t border-slate-100 flex-none">
								<button
									type="button"
									onClick={() => setIsCreateModalOpen(false)}
									className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
								>
									Cancel
								</button>
								<button
									type="submit"
									className="rounded-xl bg-[#A41821] hover:bg-[#7F1219] px-4 py-2 font-bold text-white shadow-xs cursor-pointer"
								>
									Save User
								</button>
							</div>
						</form>
					</div>
				</div>
			)}

			{/* User details & actions card */}
			{selectedUser && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in">
					<button
						type="button"
						aria-label="Close user details"
						className="absolute inset-0 cursor-default"
						onClick={() => setSelectedUser(null)}
					/>
					<div className="relative w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-xl border border-slate-100 space-y-4 my-auto">
						<div className="flex items-start justify-between gap-3">
							<div className="flex items-center gap-3 min-w-0">
								<UserAvatar name={selectedUser.name} size="lg" />
								<div className="min-w-0">
									<div className="flex items-center gap-1.5">
										<h2 className="text-base font-bold text-slate-900 truncate">
											{selectedUser.name}
										</h2>
										{selectedUser.id === currentUser?.id && (
											<span className="rounded bg-slate-200 px-1 py-0.2 text-[9px] font-bold text-slate-700 font-mono">
												YOU
											</span>
										)}
									</div>
									<p className="text-[11px] text-slate-400 truncate">
										{selectedUser.email || "No email assigned"}
									</p>
								</div>
							</div>
							<button
								type="button"
								onClick={() => setSelectedUser(null)}
								className="text-slate-400 hover:text-slate-600 cursor-pointer p-1"
							>
								✕
							</button>
						</div>

						{(() => {
							const badge = formatRoleBadge(selectedUser.role);
							const isSelf = selectedUser.id === currentUser?.id;
							return (
								<>
									<div className="grid grid-cols-2 gap-2.5 text-xs rounded-xl border border-slate-100 bg-slate-50/80 p-3">
										<div>
											<span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
												Role
											</span>
											<span
												className={`mt-1 inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${badge.style}`}
											>
												{badge.label}
											</span>
										</div>
										<div>
											<span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
												Status
											</span>
											<span
												className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
													selectedUser.active
														? "bg-emerald-50 text-[#017C4D]"
														: "bg-slate-100 text-slate-400"
												}`}
											>
												<span
													className={`h-1.5 w-1.5 rounded-full ${
														selectedUser.active ? "bg-[#017C4D]" : "bg-slate-400"
													}`}
												/>
												{selectedUser.active ? "Active" : "Inactive"}
											</span>
										</div>
										<div>
											<span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
												Phone
											</span>
											<span className="mt-1 block font-mono font-semibold text-slate-700">
												{selectedUser.phone || "—"}
											</span>
										</div>
										<div>
											<span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
												GPS Status
											</span>
											<div className="mt-1">
												<LocationPermissionBadge
													role={selectedUser.role}
													permission={selectedUser.locationPermission}
												/>
											</div>
										</div>
										<div className="col-span-2">
											<span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
												Activity
											</span>
											<span className="mt-1 block font-medium text-slate-700">
												{selectedUser.stats?.assignments || 0} assignments ·{" "}
												{selectedUser.stats?.createdAudits || 0} audits
											</span>
										</div>
									</div>

									<div className="space-y-2 border-t border-slate-100 pt-3">
										<p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
											Actions
										</p>
										<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
											{canImpersonate && !isSelf && selectedUser.active && (
												<button
													type="button"
													disabled={isImpersonatingLoading}
													onClick={() => {
														setSelectedUser(null);
														handleImpersonate(selectedUser);
													}}
													className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-[#017C4D] hover:bg-emerald-100 transition cursor-pointer disabled:opacity-40 sm:col-span-2"
												>
													Sign in as User
												</button>
											)}
											<button
												type="button"
												onClick={() => {
													setSelectedUser(null);
													handleOpenEditModal(selectedUser);
												}}
												className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
											>
												Edit Profile
											</button>
											<button
												type="button"
												onClick={() => handleToggleActive(selectedUser)}
												className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
											>
												{selectedUser.active ? "Deactivate" : "Activate"}
											</button>
											<button
												type="button"
												onClick={() => {
													setDeleteCandidate(selectedUser);
													setSelectedUser(null);
												}}
												className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-[#A41821] hover:bg-red-100 transition cursor-pointer sm:col-span-2"
											>
												Delete User
											</button>
										</div>
									</div>
								</>
							);
						})()}
					</div>
				</div>
			)}

			{/* Edit User Modal */}
			{editingUser && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in">
					<div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-xl border border-slate-100 space-y-4 my-auto max-h-[90vh] flex flex-col">
						<div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-none">
							<div>
								<h2 className="text-base font-bold text-slate-900">
									Edit User Profile
								</h2>
								<p className="text-[10px] text-slate-400 font-mono truncate max-w-[200px]">
									ID: {editingUser.id}
								</p>
							</div>
							<button
								type="button"
								onClick={() => setEditingUser(null)}
								className="text-slate-400 hover:text-slate-600 cursor-pointer p-1"
							>
								✕
							</button>
						</div>

						<form
							onSubmit={handleEditSubmit}
							className="space-y-3.5 text-xs overflow-y-auto flex-1 pr-1"
						>
							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									Full Name
								</label>
								<input
									type="text"
									required
									value={editFormData.name}
									onChange={(e) =>
										setEditFormData({ ...editFormData, name: e.target.value })
									}
									className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden"
								/>
							</div>

							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									Phone Number
								</label>
								<input
									type="tel"
									required
									value={editFormData.phone}
									onChange={(e) =>
										setEditFormData({
											...editFormData,
											phone: normalizeEthiopianPhone(e.target.value),
										})
									}
									className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono font-semibold text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden"
								/>
							</div>

							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									Email
								</label>
								<input
									type="email"
									placeholder="name@aires.et"
									value={editFormData.email}
									onChange={(e) =>
										setEditFormData({ ...editFormData, email: e.target.value })
									}
									className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden"
								/>
							</div>

							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									Reset Password (Leave blank to keep current)
								</label>
								<div className="relative">
									<input
										type={showEditPassword ? "text" : "password"}
										placeholder="Enter new password to reset"
										value={editFormData.password}
										onChange={(e) =>
											setEditFormData({
												...editFormData,
												password: e.target.value,
											})
										}
										className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-sm text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden"
									/>
									<button
										type="button"
										tabIndex={-1}
										onClick={() => setShowEditPassword(!showEditPassword)}
										className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 transition cursor-pointer"
									>
										{showEditPassword ? "Hide" : "Show"}
									</button>
								</div>
								<p className="mt-1 text-[11px] leading-relaxed text-slate-500">
									If you enter a password here, they will be asked to replace it the next time they sign in.
								</p>
							</div>

							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									System Role
								</label>
								<select
									value={editFormData.role}
									onChange={(e) =>
										setEditFormData({ ...editFormData, role: e.target.value })
									}
									className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden cursor-pointer"
								>
									<RoleSelectOptions includeSuperAdmin={isSuperAdmin} />
								</select>
							</div>

							<div>
								<label className="block font-semibold text-slate-700 mb-1">
									Account Status
								</label>
								<select
									value={editFormData.active ? "true" : "false"}
									onChange={(e) =>
										setEditFormData({
											...editFormData,
											active: e.target.value === "true",
										})
									}
									className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] outline-hidden cursor-pointer"
								>
									<option value="true">Active (Can log in)</option>
									<option value="false">Inactive (Suspended)</option>
								</select>
							</div>

							<div className="flex justify-end gap-2 pt-3 border-t border-slate-100 flex-none">
								<button
									type="button"
									onClick={() => setEditingUser(null)}
									className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
								>
									Cancel
								</button>
								<button
									type="submit"
									className="rounded-xl bg-[#A41821] hover:bg-[#7F1219] px-4 py-2 font-bold text-white shadow-xs cursor-pointer"
								>
									Update User
								</button>
							</div>
						</form>
					</div>
				</div>
			)}

			{/* Reusable ConfirmDialog Component (No window.confirm!) */}
			<ConfirmDialog
				open={Boolean(deleteCandidate)}
				title={`Remove user ${deleteCandidate?.name}?`}
				message={`Are you sure you want to delete ${deleteCandidate?.name} (${deleteCandidate?.role})?`}
				details="If this user has recorded field audits or observations, their account will be deactivated instead of permanently deleted to preserve audit trail integrity."
				confirmLabel="Remove User"
				cancelLabel="Cancel"
				variant="danger"
				isConfirming={isDeletingUser}
				onCancel={() => setDeleteCandidate(null)}
				onConfirm={handleConfirmDelete}
			/>
		</div>
	);
};

export const PrivilegesManagementTab = () => {
	const [selectedRole, setSelectedRole] = useState("SUPER_ADMIN");
	const [currentPermissions, setCurrentPermissions] = useState(
		getStoredPermissions(),
	);
	const [allowedPages, setAllowedPages] = useState([]);

	useEffect(() => {
		const pages = NAVIGATION.filter((item) =>
			canRoleViewPage(selectedRole, item.id),
		).map((item) => item.id);
		setAllowedPages(pages);
	}, [selectedRole]);

	const rolePermissionsList = currentPermissions[selectedRole] || [];

	const locked = selectedRole === "SUPER_ADMIN";

	const handleToggleActionPermission = (permId) => {
		if (locked) return;
		const updatedList = rolePermissionsList.includes(permId)
			? rolePermissionsList.filter((p) => p !== permId)
			: [...rolePermissionsList, permId];

		const newMatrix = {
			...currentPermissions,
			[selectedRole]: updatedList,
		};

		setCurrentPermissions(newMatrix);
		saveStoredPermissions(newMatrix);
		toast.success(`Updated action permissions for ${roleLabel(selectedRole)}`);
	};

	const handleTogglePageAccess = (pageId) => {
		if (locked) return;
		const updated = allowedPages.includes(pageId)
			? allowedPages.filter((id) => id !== pageId)
			: [...allowedPages, pageId];

		setAllowedPages(updated);
		saveRolePageAccess(selectedRole, updated);
		toast.success(`Updated page navigation for ${roleLabel(selectedRole)}`);
	};

	const handleResetDefaults = () => {
		setCurrentPermissions(DEFAULT_ROLE_PERMISSIONS);
		saveStoredPermissions(DEFAULT_ROLE_PERMISSIONS);
		localStorage.removeItem("aires_custom_role_pages");
		toast.success("Reset role permissions to system defaults");
	};

	return (
		<div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
			{/* Role Switcher */}
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
				<div>
					<h2 className="text-sm font-black text-slate-900">
						Role Privileges &amp; Navigation Security
					</h2>
					<p className="text-xs text-slate-500">
						Grant or revoke view access and mutating action capabilities per
						role
					</p>
				</div>

				<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
					<label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
						Filter by role
						<select
							value={selectedRole}
							onChange={(event) => setSelectedRole(event.target.value)}
							className="min-w-48 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 outline-hidden focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821]"
						>
							<option value="SUPER_ADMIN">Super Admin</option>
							{PRIVILEGE_GROUPS.map((group) => (
								<optgroup key={group.label} label={group.label}>
									{group.roles.map((role) => (
										<option key={role.id} value={role.id}>
											{role.label}
										</option>
									))}
								</optgroup>
							))}
						</select>
					</label>
					<button
						type="button"
						onClick={handleResetDefaults}
						className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
					>
						Reset Defaults
					</button>
				</div>
			</div>

			{/* Matrix 1: Page Navigation Visibility */}
			<div className="space-y-3">
				<div>
					<h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
						1. Page Navigation Privileges (Sidebar Access)
					</h3>
					<p className="text-xs text-slate-500">
						{locked
							? "Super Admin always has every page and every action. This level cannot be reduced."
							: "Unchecking a page removes it from the sidebar and prevents navigation."}
					</p>
				</div>

				<div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
					{NAVIGATION.filter((nav) => nav.id !== "login-audit" || locked).map((nav) => {
						const isChecked = allowedPages.includes(nav.id);

						return (
							<label
								key={nav.id}
								className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 text-xs transition ${
									isChecked
										? "border-emerald-200 bg-emerald-50/40 text-slate-900"
										: "border-slate-200 bg-slate-50/50 text-slate-400"
								}`}
							>
								<div className="flex items-center gap-2.5">
									<input
										type="checkbox"
										checked={locked || isChecked}
										disabled={locked}
										onChange={() => handleTogglePageAccess(nav.id)}
										className="h-4 w-4 rounded border-slate-300 accent-[#017C4D] cursor-pointer disabled:cursor-not-allowed"
									/>
									<span className="font-bold">{nav.label}</span>
								</div>
							{/* 	<span className="font-mono text-[10px] text-slate-400">
									{nav.path}
								</span> */}
							</label>
						);
					})}
				</div>
			</div>

			{/* Matrix 2: Action & Mutation Capabilities */}
			<div className="space-y-3 pt-3 border-t border-slate-100">
				<div>
					<h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
						2. Operational Actions &amp; Data Mutation Capabilities
					</h3>
					<p className="text-xs text-slate-500">
						Unchecking prevents creating, editing, approving, or setting prices.
					</p>
				</div>

				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
					{ACTION_DESCRIPTIONS.map((action) => {
						const isAllowed = rolePermissionsList.includes(action.id);

						return (
							<label
								key={action.id}
								className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-xs transition ${
									isAllowed
										? "border-emerald-200 bg-emerald-50/40 text-slate-900 shadow-2xs"
										: "border-slate-200 bg-white text-slate-500"
								}`}
							>
								<input
									type="checkbox"
									checked={locked || isAllowed}
									disabled={locked}
									onChange={() => handleToggleActionPermission(action.id)}
									className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#017C4D] cursor-pointer disabled:cursor-not-allowed"
								/>
								<div>
									<p className="font-bold text-slate-900">{action.label}</p>
									<p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
										{action.description}
									</p>
								</div>
							</label>
						);
					})}
				</div>
			</div>
		</div>
	);
};