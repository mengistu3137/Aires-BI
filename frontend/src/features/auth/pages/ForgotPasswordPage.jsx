import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import { forgotPasswordRequest } from "@/services/api/auth.api.js";
import {
	AuthCardLayout,
	AuthInlineError,
	authButtonClass,
	authInputClass,
} from "../components/AuthCardLayout.jsx";

export const ForgotPasswordPage = () => {
	const location = useLocation();
	const [email, setEmail] = useState(location.state?.email || "");
	const [sentTo, setSentTo] = useState("");
	const [errorMessage, setErrorMessage] = useState("");
	const [isSending, setIsSending] = useState(false);

	const handleSubmit = async (event) => {
		event.preventDefault();
		setErrorMessage("");

		const cleanEmail = email.trim().toLowerCase();
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
			setErrorMessage("Enter the email address on your account.");
			return;
		}

		setIsSending(true);
		try {
			await forgotPasswordRequest({ email: cleanEmail });
			setSentTo(cleanEmail);
		} catch (error) {
			setErrorMessage(
				error.message === "Validation failed"
					? "Enter a valid email address."
					: error.message || "The reset email could not be sent.",
			);
		} finally {
			setIsSending(false);
		}
	};

	if (sentTo) {
		return (
			<AuthCardLayout title="Check your email">
				<div role="status" className="space-y-3 text-xs leading-relaxed text-slate-600">
					<p>
						If an account uses <span className="font-bold text-slate-900">{sentTo}</span>, we sent
						password reset instructions from{" "}
						<span className="font-bold text-slate-900">donotreply@airescommunications.com</span>.
					</p>
					<p>The link expires in 30 minutes. Check your spam or junk folder if you do not see it.</p>
					<button
						type="button"
						onClick={() => setSentTo("")}
						className="cursor-pointer font-semibold text-[#A41821] hover:underline"
					>
						Try another email
					</button>
				</div>
			</AuthCardLayout>
		);
	}

	return (
		<AuthCardLayout
			title="Forgot your password?"
			description="Enter the email address on your account and we will send you instructions to reset your password."
		>
			<form onSubmit={handleSubmit} className="space-y-4" noValidate>
				<AuthInlineError message={errorMessage} />
				<label className="block">
					<span className="mb-1.5 block text-xs font-bold text-slate-700">Email</span>
					<input
						type="email"
						name="email"
						autoComplete="email"
						autoFocus
						placeholder="name@aires.et"
						value={email}
						onChange={(event) => setEmail(event.target.value)}
						disabled={isSending}
						className={authInputClass}
					/>
				</label>
				<button type="submit" disabled={isSending} className={authButtonClass}>
					{isSending ? "Sending..." : "Send reset instructions"}
				</button>
				<p className="text-[11px] leading-relaxed text-slate-400">
					If your account has no email address, ask an administrator to reset your password.
				</p>
			</form>
		</AuthCardLayout>
	);
};
