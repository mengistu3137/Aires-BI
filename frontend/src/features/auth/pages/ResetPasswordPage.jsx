import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { resetPasswordRequest, verifyResetTokenRequest } from "@/services/api/auth.api.js";
import {
	AuthCardLayout,
	AuthInlineError,
	authButtonClass,
	authInputClass,
} from "../components/AuthCardLayout.jsx";

const INVALID_LINK = "This password reset link is invalid or has expired. Please request a new one.";

export const ResetPasswordPage = () => {
	const [searchParams] = useSearchParams();
	const token = searchParams.get("token") || "";
	const tokenLooksValid = /^[a-f0-9]{64}$/.test(token);

	const [status, setStatus] = useState(tokenLooksValid ? "checking" : "invalid");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [showPasswords, setShowPasswords] = useState(false);
	const [errorMessage, setErrorMessage] = useState("");
	const [isSaving, setIsSaving] = useState(false);

	useEffect(() => {
		if (!tokenLooksValid) return undefined;
		let cancelled = false;
		verifyResetTokenRequest({ token })
			.then(() => {
				if (!cancelled) setStatus("ready");
			})
			.catch((error) => {
				if (cancelled) return;
				if (error.status === 400) {
					setStatus("invalid");
				} else {
					// A network hiccup should not block the form; submitting checks the link again.
					setErrorMessage(error.message || "The reset link could not be checked.");
					setStatus("ready");
				}
			});
		return () => {
			cancelled = true;
		};
	}, [token, tokenLooksValid]);

	const handleSubmit = async (event) => {
		event.preventDefault();
		setErrorMessage("");

		if (newPassword.length < 8) {
			setErrorMessage("The new password must be at least 8 characters.");
			return;
		}
		if (newPassword.length > 72) {
			setErrorMessage("The new password must be at most 72 characters.");
			return;
		}
		if (newPassword !== confirmPassword) {
			setErrorMessage("The new password and confirmation do not match.");
			return;
		}

		setIsSaving(true);
		try {
			await resetPasswordRequest({ token, newPassword });
			setStatus("done");
		} catch (error) {
			if (error.status === 400 && error.message !== "Validation failed") {
				setStatus("invalid");
			} else {
				setErrorMessage(error.message || "The password could not be reset.");
			}
		} finally {
			setIsSaving(false);
		}
	};

	if (status === "checking") {
		return (
			<AuthCardLayout title="Reset your password">
				<p role="status" className="text-xs text-slate-500">
					Checking your reset link...
				</p>
			</AuthCardLayout>
		);
	}

	if (status === "invalid") {
		return (
			<AuthCardLayout title="Reset link unavailable" description={INVALID_LINK}>
				<Link to="/forgot-password" className={authButtonClass}>
					Request a new link
				</Link>
			</AuthCardLayout>
		);
	}

	if (status === "done") {
		return (
			<AuthCardLayout
				title="Password reset"
				showBackLink={false}
				description="Your password has been changed. Sign in with your new password."
			>
				<Link to="/login" className={authButtonClass}>
					Go to sign in
				</Link>
			</AuthCardLayout>
		);
	}

	return (
		<AuthCardLayout
			title="Choose a new password"
			description="Use at least 8 characters. Other devices signed in to this account will be signed out."
		>
			<form onSubmit={handleSubmit} className="space-y-4" noValidate>
				<AuthInlineError message={errorMessage} />
				<label className="block">
					<span className="mb-1.5 block text-xs font-bold text-slate-700">New password</span>
					<input
						type={showPasswords ? "text" : "password"}
						autoComplete="new-password"
						autoFocus
						value={newPassword}
						onChange={(event) => setNewPassword(event.target.value)}
						disabled={isSaving}
						className={authInputClass}
					/>
				</label>
				<label className="block">
					<span className="mb-1.5 block text-xs font-bold text-slate-700">Confirm new password</span>
					<input
						type={showPasswords ? "text" : "password"}
						autoComplete="new-password"
						value={confirmPassword}
						onChange={(event) => setConfirmPassword(event.target.value)}
						disabled={isSaving}
						className={authInputClass}
					/>
				</label>
				<button
					type="button"
					onClick={() => setShowPasswords((current) => !current)}
					className="cursor-pointer text-xs font-semibold text-slate-500 hover:text-slate-800"
				>
					{showPasswords ? "Hide passwords" : "Show passwords"}
				</button>
				<button type="submit" disabled={isSaving} className={authButtonClass}>
					{isSaving ? "Resetting..." : "Reset password"}
				</button>
			</form>
		</AuthCardLayout>
	);
};
