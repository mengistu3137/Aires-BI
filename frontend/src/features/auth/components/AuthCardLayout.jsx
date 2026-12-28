import React from "react";
import { Link } from "react-router-dom";

export const authInputClass =
	"w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-hidden transition focus:border-[#A41821] focus:ring-1 focus:ring-[#A41821] disabled:bg-slate-100";

export const authButtonClass =
	"flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A41821] py-3.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#7F1219] disabled:opacity-50";

export const AuthInlineError = ({ message }) =>
	message ? (
		<div
			role="alert"
			className="rounded-xl border border-red-200 bg-red-50/80 p-3 text-xs font-semibold leading-tight text-[#A41821]"
		>
			{message}
		</div>
	) : null;

export const AuthCardLayout = ({ title, description, children, showBackLink = true }) => (
	<div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-8 sm:px-6 sm:py-12">
		<div className="mx-auto w-full max-w-sm">
			<div className="mb-6 space-y-3 text-center">
				<div className="flex justify-center">
					<img
						src="/aires-logo.svg"
						alt="Aires Communication"
						className="h-16 w-auto object-contain drop-shadow-xs"
					/>
				</div>
				<div className="flex items-baseline justify-center font-black leading-none tracking-tight select-none">
					<span className="text-2xl tracking-tight text-[#A41821] sm:text-3xl">AIRES</span>
					<span className="-ml-0.5 text-3xl font-black tracking-tighter text-[#017C4D] sm:text-4xl">
						BI
					</span>
				</div>
			</div>

			<div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
				<h1 className="text-base font-black text-slate-900">{title}</h1>
				{description && <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>}
				<div className="mt-4">{children}</div>
			</div>

			{showBackLink && (
				<Link
					to="/login"
					className="mt-4 block w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800"
				>
					Back to sign in
				</Link>
			)}
		</div>
	</div>
);
